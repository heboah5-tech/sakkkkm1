import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://fbaab287b7c7234d69447cc4a9a4ec26@o4511212357353472.ingest.us.sentry.io/4511212359909376",
  tracesSampleRate: 1.0,
  sendDefaultPii: true,
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
