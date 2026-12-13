import { z } from 'zod';

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100),
    email: z.string().trim().toLowerCase().email('Valid email is required').max(254),
    password: z
      .string()
      .min(10, 'Password must be at least 10 characters')
      .max(72, 'Password cannot exceed 72 characters'),
    workspaceName: z.string().trim().min(1, 'Workspace name is required').max(100),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Valid email is required').max(254),
    password: z.string().min(1, 'Password is required').max(72),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    currentPassword: z.string().min(1).max(72).optional(),
    newPassword: z.string().min(10).max(72).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.newPassword && !data.currentPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['currentPassword'],
        message: 'Current password is required to set a new password',
      });
    }
    if (!data.name && !data.newPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['name'],
        message: 'At least one profile field must be provided',
      });
    }
  });
