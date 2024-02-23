import { Col, Row } from 'antd';
import { FC } from 'react';
import { LPSTImage } from '../image';

export type Review = {
  content: string;
  user: string;
};

type LPSTReviewProps = {
  reviews: Review[];
};

export const LPSTReview: FC<LPSTReviewProps> = (props) => {
  const { reviews } = props;

  return (
    <Row
      className="text-white items-center justify-center bg-primary p-8 gap-4 !mx-0 lg:py-16"
      gutter={32}
    >
      <Col span={24}>
        <div className="text-center">
          <h3 className="text-5xl mb-0 lg:mb-6">Ils ont adoré...</h3>
        </div>
      </Col>

      {reviews.map((review) => (
        <Col key={review.user} lg={{ span: 5 }}>
          <div className="text-center">
            <LPSTImage
              className="hidden max-w-xs max-h-xs mb-4 lg:block"
              src="/photos/restaurant/stars.png"
              alt="étoiles"
            />
            <p>
              {review.content}
              <br />
              <br />
              <span className="font-medium">{review.user}</span>
            </p>
          </div>
        </Col>
      ))}
    </Row>
  );
};
