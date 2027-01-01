import mongoose from 'mongoose';

export const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed', 'archived'];
export const PROJECT_PRIORITIES = ['low', 'medium', 'high', 'critical'];

const projectSchema = new mongoose.Schema(
  {
    workspace: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Workspace',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: [2, 'Project name must be at least 2 characters'],
      maxlength: [100, 'Project name cannot exceed 100 characters'],
    },
    key: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 10,
      default: 'PRJ',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: '',
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'active',
      index: true,
    },
    priority: {
      type: String,
      enum: PROJECT_PRIORITIES,
      default: 'medium',
    },
    deadline: {
      type: Date,
      default: null,
      index: true,
    },
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    tags: {
      type: [String],
      default: [],
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    archivedAt: {
      type: Date,
      default: null,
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

projectSchema.index({ workspace: 1, status: 1, createdAt: -1 });
projectSchema.index({ name: 'text', description: 'text', tags: 'text' });

export const Project = mongoose.model('Project', projectSchema);
export default Project;
