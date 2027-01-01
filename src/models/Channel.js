import mongoose from 'mongoose';

const channelSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 60,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 240,
      default: '',
    },
    type: {
      type: String,
      enum: ['channel', 'direct'],
      default: 'channel',
      index: true,
    },
    isPrivate: {
      type: Boolean,
      default: false,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastMessagePreview: {
      type: String,
      default: '',
      maxlength: 140,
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

channelSchema.index({ workspace: 1, type: 1, lastMessageAt: -1 });

export const Channel = mongoose.model('Channel', channelSchema);
export default Channel;
