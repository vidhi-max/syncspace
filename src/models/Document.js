import mongoose from 'mongoose';

const collaboratorPermissionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    permission: {
      type: String,
      enum: ['edit', 'view'],
      default: 'edit',
    },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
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
      required: [true, 'Document title is required'],
      trim: true,
      maxlength: [160, 'Title cannot exceed 160 characters'],
      default: 'Untitled Document',
    },
    content: {
      type: String,
      default: '<p></p>',
    },
    plainText: {
      type: String,
      default: '',
    },
    yjsState: {
      type: String,
      default: '',
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    visibility: {
      type: String,
      enum: ['workspace', 'restricted'],
      default: 'workspace',
    },
    workspacePermission: {
      type: String,
      enum: ['edit', 'view'],
      default: 'edit',
    },
    permissions: {
      type: [collaboratorPermissionSchema],
      default: [],
    },
    shareToken: {
      type: String,
      default: undefined,
    },
    isShareLinkEnabled: {
      type: Boolean,
      default: false,
    },
    shareLinkPermission: {
      type: String,
      enum: ['view', 'edit'],
      default: 'view',
    },
    tags: {
      type: [String],
      default: [],
    },
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastEditedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastSavedAt: {
      type: Date,
      default: Date.now,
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

documentSchema.index({ workspace: 1, updatedAt: -1 });
documentSchema.index({ title: 'text', plainText: 'text', tags: 'text' });
documentSchema.index(
  { shareToken: 1 },
  { unique: true, partialFilterExpression: { shareToken: { $type: 'string' } } }
);

export const Document = mongoose.model('Document', documentSchema);
export default Document;
