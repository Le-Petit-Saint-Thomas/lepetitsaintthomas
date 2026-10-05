import type { IUserRepository } from '@application/interfaces/i-user-repository';
import type { User, CreateUserInput } from '@domain/entities/user';
import type { PrismaClient } from '@prisma/client';

interface Dependencies {
  db: PrismaClient;
}

export const buildUserRepository = ({ db }: Dependencies): IUserRepository => ({
  create: async (userData: CreateUserInput): Promise<User> => {
    const user = await db.user.create({
      data: userData,
    });
    return user;
  },

  findByEmail: async (email: string): Promise<User | null> => {
    const user = await db.user.findUnique({
      where: { email },
    });
    return user;
  },

  findByGoogleId: async (googleId: string): Promise<User | null> => {
    const user = await db.user.findUnique({
      where: { googleId },
    });
    return user;
  },

  findById: async (id: string): Promise<User | null> => {
    const user = await db.user.findUnique({
      where: { id },
    });
    return user;
  },

  update: async (id: string, userData: Partial<CreateUserInput>): Promise<User> => {
    const user = await db.user.update({
      data: userData,
      where: { id },
    });
    return user;
  },
});
