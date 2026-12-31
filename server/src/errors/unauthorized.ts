import { StatusCodes } from "http-status-codes";
import CustomApi from "./custom-api";

/** 403: signed in, but not allowed to do this. (HTTP names this status "Forbidden".) */
export class UnauthorizedError extends CustomApi {
  constructor(message: string) {
    super(message);
    this.statusCode = StatusCodes.FORBIDDEN;
  }
}
