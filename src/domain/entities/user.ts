export interface User {
  id: string;
  googleId: string;
  email: string;
  displayName: string;
  firstName: string;
  lastName: string;
  picture: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CreateUserInput = Omit<User, 'id' | 'createdAt' | 'updatedAt'>;
