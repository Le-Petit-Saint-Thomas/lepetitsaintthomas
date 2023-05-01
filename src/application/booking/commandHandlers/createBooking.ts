import { z } from 'zod';
import { Dependencies } from 'src/infrastructure/di';
import { Booking, Category } from 'src/domain/entities';

export type CreateBookingCommand = Readonly<{
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  seats: number;
  arrivalDate: Date;
  comment?: string;
  category: Category;
  createdAt: Date;
  updatedAt: Date;
}>;

export const validate = async (command: CreateBookingCommand) => {
  try {
    const schema: z.infer<typeof CreateBookingCommand> = z.object({
      published: z.boolean().required(),
      title: Yup.string().min(1).required(),
    });

    await schema.parse(command, { abortEarly: false, strict: true });
  } catch (error) {
    throw new ValidationException(error as Yup.ValidationError);
  }
};

export const buildCreateBookingHandler = ({
  bookingRepository,
}: Pick<Dependencies, 'bookingRepository'>) => {
  return async function createBookingCommand(command: CreateBookingCommand) {
    await validate(command);

    const booking = new Booking({
      createdAt: new Date(),
      published: command.published,
      title: command.title,
    });

    const { id } = await bookingRepository.create({ booking });

    return {
      id,
    };
  };
};
