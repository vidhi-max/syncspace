import { User } from '../models/User.js';
import { WorkspaceMember } from '../models/WorkspaceMember.js';
import { Invitation } from '../models/Invitation.js';
import { Notification } from '../models/Notification.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { signToken } from '../utils/jwt.js';
import { generateRawToken, hashToken } from '../utils/slug.js';
import { sendPasswordResetEmail } from '../services/emailService.js';
import { deleteStoredFile } from '../services/storageService.js';
import env from '../config/env.js';

function setAuthCookie(res, token) {
  res.cookie('syncspace_token', token, {
    httpOnly: true,
    sameSite: env.isProd ? 'strict' : 'lax',
    secure: env.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, jobTitle } = req.body;
  const normalizedEmail = String(email).toLowerCase().trim();

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const user = await User.create({
    name: String(name).trim(),
    email: normalizedEmail,
    password,
    jobTitle: jobTitle ? String(jobTitle).trim() : '',
  });

  const token = signToken(user._id);
  setAuthCookie(res, token);

  const pendingInvites = await Invitation.countDocuments({
    email: normalizedEmail,
    status: 'pending',
    expiresAt: { $gt: new Date() },
  });

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: {
      token,
      user: user.toJSON(),
      pendingInvites,
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = String(email).toLowerCase().trim();

  const user = await User.findOne({ email: normalizedEmail }).select('+password');
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const matches = await user.comparePassword(password);
  if (!matches) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  user.lastSeenAt = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user._id);
  setAuthCookie(res, token);

  res.json({
    success: true,
    message: 'Signed in successfully.',
    data: {
      token,
      user: user.toJSON(),
    },
  });
});

export const logout = asyncHandler(async (req, res) => {
  res.clearCookie('syncspace_token', {
    httpOnly: true,
    sameSite: env.isProd ? 'strict' : 'lax',
    secure: env.isProd,
  });

  if (req.user) {
    await User.findByIdAndUpdate(req.user._id, {
      isOnline: false,
      lastSeenAt: new Date(),
    });
  }

  res.json({ success: true, message: 'Signed out successfully.' });
});

export const getMe = asyncHandler(async (req, res) => {
  const [memberships, unreadNotifications, pendingInvites] = await Promise.all([
    WorkspaceMember.countDocuments({ user: req.user._id }),
    Notification.countDocuments({ recipient: req.user._id, isRead: false }),
    Invitation.countDocuments({
      email: req.user.email,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    }),
  ]);

  res.json({
    success: true,
    data: {
      user: req.user.toJSON(),
      counts: {
        workspaces: memberships,
        unreadNotifications,
        pendingInvites,
      },
    },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const allowed = {};
  if (typeof req.body.name === 'string') allowed.name = req.body.name.trim();
  if (typeof req.body.jobTitle === 'string') allowed.jobTitle = req.body.jobTitle.trim();
  if (typeof req.body.bio === 'string') allowed.bio = req.body.bio.trim();
  if (['light', 'dark', 'system'].includes(req.body.themePreference)) {
    allowed.themePreference = req.body.themePreference;
  }

  const user = await User.findByIdAndUpdate(req.user._id, allowed, {
    new: true,
    runValidators: true,
  });

  res.json({
    success: true,
    message: 'Profile updated.',
    data: { user: user.toJSON() },
  });
});

export const uploadProfileAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please select an image file to upload.');
  }

  const currentUser = await User.findById(req.user._id);
  if (currentUser.avatarUrl && currentUser.avatarUrl.startsWith('/uploads/avatars/')) {
    const oldFilename = currentUser.avatarUrl.split('/').pop();
    deleteStoredFile('avatars', oldFilename);
  }

  const avatarUrl = `/uploads/avatars/${req.file.filename}`;
  currentUser.avatarUrl = avatarUrl;
  await currentUser.save({ validateBeforeSave: false });

  res.json({
    success: true,
    message: 'Profile picture updated.',
    data: { user: currentUser.toJSON() },
  });
});

export const removeProfileAvatar = asyncHandler(async (req, res) => {
  const currentUser = await User.findById(req.user._id);
  if (currentUser.avatarUrl && currentUser.avatarUrl.startsWith('/uploads/avatars/')) {
    const oldFilename = currentUser.avatarUrl.split('/').pop();
    deleteStoredFile('avatars', oldFilename);
  }
  currentUser.avatarUrl = '';
  await currentUser.save({ validateBeforeSave: false });

  res.json({
    success: true,
    message: 'Profile picture removed.',
    data: { user: currentUser.toJSON() },
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  const user = await User.findById(req.user._id).select('+password');
  const matches = await user.comparePassword(currentPassword);
  if (!matches) {
    throw new ApiError(400, 'Current password is incorrect.');
  }

  if (currentPassword === newPassword) {
    throw new ApiError(400, 'New password must be different from the current password.');
  }

  user.password = newPassword;
  await user.save();

  const token = signToken(user._id);
  setAuthCookie(res, token);

  res.json({
    success: true,
    message: 'Password updated successfully.',
    data: { token },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const normalizedEmail = String(req.body.email).toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+resetPasswordTokenHash +resetPasswordExpiresAt'
  );

  let resetPreviewUrl = undefined;

  if (user) {
    const rawToken = generateRawToken(32);
    user.resetPasswordTokenHash = hashToken(rawToken);
    user.resetPasswordExpiresAt = new Date(
      Date.now() + env.resetTokenExpiresMinutes * 60 * 1000
    );
    await user.save({ validateBeforeSave: false });

    const mailResult = await sendPasswordResetEmail({
      email: user.email,
      name: user.name,
      resetToken: rawToken,
    });
    if (!env.isProd) {
      resetPreviewUrl = mailResult.resetUrl;
    }
  }

  res.json({
    success: true,
    message: 'If an account matches that email, a password reset link has been sent.',
    ...(!env.isProd && resetPreviewUrl ? { data: { resetPreviewUrl } } : {}),
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  const tokenHash = hashToken(token);

  const user = await User.findOne({
    resetPasswordTokenHash: tokenHash,
    resetPasswordExpiresAt: { $gt: new Date() },
  }).select('+password +resetPasswordTokenHash +resetPasswordExpiresAt');

  if (!user) {
    throw new ApiError(400, 'This password reset link is invalid or has expired.');
  }

  user.password = password;
  user.resetPasswordTokenHash = null;
  user.resetPasswordExpiresAt = null;
  await user.save();

  const authToken = signToken(user._id);
  setAuthCookie(res, authToken);

  res.json({
    success: true,
    message: 'Password has been reset successfully.',
    data: { token: authToken, user: user.toJSON() },
  });
});
