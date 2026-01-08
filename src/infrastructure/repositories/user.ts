import { PrismaClient } from '@prisma/client';
import { IUserRepository } from '@application/interfaces';
import { User, CreateUserInput } from '@domain/entities';

type Dependencies = {
  db: PrismaClient;
};

export const buildUserRepository = ({ db }: Dependencies): IUserRepository => ({
  findByGoogleId: async (googleId: string): Promise<User | null> => {
    const user = await db.user.findUnique({
      where: { googleId },
    });
    return user;
  },

  findByEmail: async (email: string): Promise<User | null> => {
    const user = await db.user.findUnique({
      where: { email },
    });
    return user;
  },

  findById: async (id: string): Promise<User | null> => {
    const user = await db.user.findUnique({
      where: { id },
    });
    return user;
  },

  create: async (userData: CreateUserInput): Promise<User> => {
    const user = await db.user.create({
      data: userData,
    });
    return user;
  },

  update: async (id: string, userData: Partial<CreateUserInput>): Promise<User> => {
    const user = await db.user.update({
      where: { id },
      data: userData,
    });
    return user;
  },
});
