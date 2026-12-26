import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const adminSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    name: {
      type: String,
      default: 'RxAssure Superadmin',
      trim: true,
    },
    role: {
      type: String,
      default: 'superadmin',
      enum: ['superadmin'],
    },
  },
  {
    timestamps: true,
  },
);

adminSchema.methods.comparePassword = function comparePassword(plainPassword) {
  return bcrypt.compare(String(plainPassword || ''), this.passwordHash);
};

adminSchema.statics.hashPassword = function hashPassword(plainPassword) {
  return bcrypt.hash(String(plainPassword || ''), 12);
};

adminSchema.set('toJSON', {
  transform(_doc, ret) {
    ret.id = String(ret._id);
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

const Admin = mongoose.models.Admin || mongoose.model('Admin', adminSchema);

export default Admin;
