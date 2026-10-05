export class GiftCard {
  public id?: string;

  public giftId: string;

  public paymentDate: Date;

  public customerName: string;

  public dailySequence: number;

  public createdAt: Date;

  public updatedAt: Date;

  constructor(giftCard: {
    id?: string;
    giftId: string;
    paymentDate: Date;
    customerName: string;
    dailySequence: number;
    createdAt: Date;
    updatedAt: Date;
  }) {
    this.id = giftCard.id;
    this.giftId = giftCard.giftId;
    this.paymentDate = giftCard.paymentDate;
    this.customerName = giftCard.customerName;
    this.dailySequence = giftCard.dailySequence;
    this.createdAt = giftCard.createdAt;
    this.updatedAt = giftCard.updatedAt;
  }
}
