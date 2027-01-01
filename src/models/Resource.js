import mongoose from 'mongoose';

const resourceSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    project: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Resource title is required'],
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 600,
      default: '',
    },
    kind: {
      type: String,
      enum: ['file', 'link'],
      required: true,
      index: true,
    },
    url: {
      type: String,
      trim: true,
      default: '',
    },
    originalName: {
      type: String,
      default: '',
    },
    storedName: {
      type: String,
      default: '',
    },
    folder: {
      type: String,
      enum: ['resources', 'chat'],
      default: 'resources',
    },
    mimeType: {
      type: String,
      default: '',
    },
    size: {
      type: Number,
      default: 0,
    },
    tags: {
      type: [String],
      default: [],
    },
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    downloads: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.storedName;
        delete ret.__v;
        return ret;
      },
    },
  }
);

resourceSchema.index({ workspace: 1, createdAt: -1 });
resourceSchema.index({ title: 'text', description: 'text', originalName: 'text', tags: 'text' });

export const Resource = mongoose.model('Resource', resourceSchema);
export default Resource;
