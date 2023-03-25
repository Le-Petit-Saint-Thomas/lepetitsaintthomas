
import { FC, useEffect } from "react";

// const Analytics: FC = () => {
//   useEffect(() => {
//     ReactGA.initialize(process.env.ANALYTICS_ID!);
//     Router.events.on("routeChangeComplete", ReactGA.pageview);

//     // @ts-ignore
//     window._axcb = window._axcb || [];
//     // @ts-ignore
//     window._axcb.push((axeptio) => {
//       axeptio.on("cookies:complete", (choices: any) => {
//         if (choices.google_analytics) {
//           ReactGA.set({ anonymizeIp: false });
//         } else {
//           ReactGA.set({ anonymizeIp: true });
//         }
//       });
//     });

//     return () => {
//       Router.events.off("routeChangeComplete", ReactGA.pageview);
//     };
//   }, []);

//   return null;
// };

// export default Analytics;
