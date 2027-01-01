import mongoose from 'mongoose';

const workspaceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Workspace name is required'],
      trim: true,
      minlength: [2, 'Workspace name must be at least 2 characters'],
      maxlength: [80, 'Workspace name cannot exceed 80 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 400,
      default: '',
    },
    accentColor: {
      type: String,
      default: '#0f766e',
      match: [/^#[0-9a-fA-F]{6}$/, 'Invalid hex color'],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    settings: {
      allowMemberInvites: { type: Boolean, default: false },
      defaultDocPermission: {
        type: String,
        enum: ['edit', 'comment', 'view'],
        default: 'edit',
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

workspaceSchema.index({ name: 'text', description: 'text' });

export const Workspace = mongoose.model('Workspace', workspaceSchema);
export default Workspace;
