import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getEnv } from '../config/env.js';
import { User } from '../models/User.js';
import { Workspace } from '../models/Workspace.js';
import { AppError } from '../utils/AppError.js';

const BCRYPT_COST = 12;
// Precomputed bcrypt hash (cost 12) for constant-time unknown-email login checks
const DUMMY_PASSWORD_HASH =
  '$2b$12$C6UzMDM.H6dfI/f/IKxGhu5u1e5cD6LqzZ6mK5lYVf8lH7n6W6x9W';

function buildWorkspaceSlug(workspaceName) {
  const base = workspaceName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'workspace';
  const suffix = crypto.randomBytes(2).toString('hex');
  return `${base}-${suffix}`;
}

export function signAuthToken(userId) {
  return jwt.sign({ sub: String(userId) }, getEnv().JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '1d',
  });
}

function formatUserResponse(user, workspace) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    workspaceId: String(user.workspaceId),
    createdAt: user.createdAt,
    workspace: workspace
      ? {
          id: String(workspace._id),
          name: workspace.name,
          slug: workspace.slug,
          statusPage: workspace.statusPage,
        }
      : undefined,
  };
}

export async function registerUser({ name, email, password, workspaceName }) {
  const normalizedEmail = email.toLowerCase().trim();
  const existing = await User.findOne({ email: normalizedEmail }).select('_id').lean();
  if (existing) {
    throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  let workspace = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      workspace = await Workspace.create({
        name: workspaceName.trim(),
        slug: buildWorkspaceSlug(workspaceName),
        statusPage: {
          enabled: false,
          title: `${workspaceName.trim()} Status`,
          description: `Real-time service status for ${workspaceName.trim()}`,
        },
      });
      break;
    } catch (err) {
      if (err?.code !== 11000 || attempt === 4) {
        throw err;
      }
    }
  }

  try {
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      workspaceId: workspace._id,
      role: 'owner',
    });

    const token = signAuthToken(user._id);
    return {
      token,
      user: formatUserResponse(user, workspace),
    };
  } catch (err) {
    await Workspace.deleteOne({ _id: workspace._id });
    if (err?.code === 11000) {
      throw new AppError(409, 'EMAIL_IN_USE', 'An account with this email already exists');
    }
    throw err;
  }
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).lean();

  const hashToCompare = user ? user.passwordHash : DUMMY_PASSWORD_HASH;
  const validPassword = await bcrypt.compare(password, hashToCompare);

  if (!user || !validPassword) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const workspace = await Workspace.findById(user.workspaceId).lean();
  const token = signAuthToken(user._id);

  return {
    token,
    user: formatUserResponse(user, workspace),
  };
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId).select('-passwordHash').lean();
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User not found');
  }
  const workspace = await Workspace.findById(user.workspaceId).lean();
  return formatUserResponse(user, workspace);
}

export async function updateUserProfile(userId, { name, currentPassword, newPassword }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(401, 'UNAUTHORIZED', 'User not found');
  }

  if (newPassword) {
    const ok = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!ok) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Current password is incorrect');
    }
    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  }

  if (name) {
    user.name = name.trim();
  }

  await user.save();
  const workspace = await Workspace.findById(user.workspaceId).lean();
  return formatUserResponse(user.toObject(), workspace);
}
