/**
 * Logs an error and, when given a response, replies with { success: false, message, error: { message } }.
 * Controllers call it in their catch block with req and res; best-effort background work calls it without them, just to
 * log. Thrown strings are player-facing messages ("Start Wood first."), so they're sent as error.message as-is. In
 * production the log is one JSON line with the request's query (minus the nonce) and body, for searching the logs.
 */
export const errorHandler = ({
  error,
  functionName,
  message,
  req,
  res,
}: {
  error: any;
  functionName: string;
  message: string;
  req?: any;
  res?: any;
}) => {
  try {
    if (process.env.NODE_ENV === "development") {
      console.error("❌ Error:", error);
    } else {
      const reqQueryParams = req?.query;
      if (reqQueryParams?.interactiveNonce) delete reqQueryParams.interactiveNonce;

      console.error(
        JSON.stringify({
          errorContext: {
            message,
            functionName,
          },
          requestContext: {
            requestId: req?.id,
            reqQueryParams,
            reqBody: req?.body,
          },
          error: JSON.stringify(error, Object.getOwnPropertyNames(error)),
        }),
      );
    }

    // Error instances serialize to {} in JSON, so send the message explicitly — the client shows error.message
    // (e.g. "No materials found") instead of only the generic per-controller message
    const errorMessage = typeof error === "string" ? error : error?.message;
    if (res && !res.headersSent) {
      return res.status(error?.status || 500).send({ error: { message: errorMessage }, message, success: false });
    }

    return { error };
  } catch (e) {
    console.error("❌ Error printing the logs", e);
    if (res && !res.headersSent) return res.status(500).send({ error: e, message, success: false });
    return { error: e };
  }
};
