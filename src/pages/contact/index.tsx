import { NextPage } from 'next';
import { LCSTPDFViewer } from '../../components/pdfViewer';

export const Contact: NextPage = () => {
  return <LCSTPDFViewer pdf={'/pdf/takeaway.pdf'} />;
};

export default Contact;
