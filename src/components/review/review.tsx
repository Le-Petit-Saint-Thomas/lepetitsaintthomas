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
      className="text-white items-center justify-center bg-primary py-16 gap-4 !mx-0"
      gutter={128}
    >
      <Col span={24}>
        <div className="text-center">
          <h3 className="text-5xl ">Ils ont adoré...</h3>
        </div>
      </Col>

      {reviews.map((review) => (
        <Col key={review.user} span={4}>
          <div className="text-center">
            <LPSTImage
              className="max-w-xs max-h-xs mb-4"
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
