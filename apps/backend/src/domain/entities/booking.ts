import type { Category as CategoryModel } from '@prisma/client';

export type Category = CategoryModel;

export class Booking {
  public id?: string;

  public firstName: string;

  public lastName: string;

  public email: string;

  public phone: string;

  public seats?: number;

  public arrivalDate?: Date;

  public eventLocation?: string;

  public comment?: string;

  public category: Category;

  public createdAt: Date;

  public updatedAt: Date;

  constructor(booking: {
    id?: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    seats?: number;
    arrivalDate?: Date;
    eventLocation?: string;
    comment?: string;
    category: Category;
    createdAt: Date;
    updatedAt: Date;
  }) {
    this.id = booking.id;
    this.firstName = booking.firstName;
    this.lastName = booking.lastName;
    this.email = booking.email;
    this.phone = booking.phone;
    this.seats = booking.seats;
    this.arrivalDate = booking.arrivalDate;
    this.eventLocation = booking.eventLocation;
    this.comment = booking.comment;
    this.category = booking.category;
    this.createdAt = booking.createdAt;
    this.updatedAt = booking.updatedAt;
  }
}
