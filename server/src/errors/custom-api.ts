import { StatusCodes } from "http-status-codes";

/** An expected error. The error handler (lib/error-handler.ts) sends its message and status code to the client. */
class CustomApi extends Error {
  /** Set by each subclass; 500 if it doesn't. */
  statusCode: StatusCodes = StatusCodes.INTERNAL_SERVER_ERROR;

  constructor(message: string) {
    super(message);
    // The subclass that was created, e.g. "DuplicateEmailError", so logs show it.
    this.name = new.target.name;
  }
}

export default CustomApi;
