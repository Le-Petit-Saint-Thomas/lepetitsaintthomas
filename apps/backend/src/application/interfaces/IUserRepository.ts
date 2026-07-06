import { User, CreateUserInput } from '@domain/entities';

export interface IUserRepository {
  findByGoogleId(googleId: string): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findById(id: string): Promise<User | null>;
  create(user: CreateUserInput): Promise<User>;
  update(id: string, user: Partial<CreateUserInput>): Promise<User>;
}
