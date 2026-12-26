const UserModel = require('../models/user.model');
const { hashPassword, comparePassword } = require('../helpers/password.helper');
const { signToken } = require('../helpers/jwt.helper');
const ROLES = require('../core/constants/roles');
const { ConflictError, UnauthorizedError, NotFoundError } = require('../core/response/error-response');

const AuthService = {
  async register({ fullName, email, password }) {
    const existing = await UserModel.findByEmail(email);
    if (existing) {
      throw new ConflictError('Email is already registered');
    }

    const passwordHash = await hashPassword(password);
    const user = await UserModel.create({
      fullName,
      email,
      passwordHash,
      role: ROLES.STUDENT,
    });

    const token = signToken({ id: user.id, email: user.email, role: user.role });
    return { user, token };
  },

  async login({ email, password }) {
    const userRecord = await UserModel.findByEmail(email);
    if (!userRecord) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const valid = await comparePassword(password, userRecord.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const user = {
      id: userRecord.id,
      full_name: userRecord.full_name,
      email: userRecord.email,
      role: userRecord.role,
      created_at: userRecord.created_at,
    };
    const token = signToken({ id: user.id, email: user.email, role: user.role });
    return { user, token };
  },

  async getProfile(userId) {
    const user = await UserModel.findById(userId);
    if (!user) {
      throw new NotFoundError('User not found');
    }
    return user;
  },
};

module.exports = AuthService;
