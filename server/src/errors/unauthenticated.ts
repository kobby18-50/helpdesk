import { StatusCodes } from "http-status-codes";
import CustomApi from "./custom-api";

/** 401: not signed in. (HTTP names this status "Unauthorized".) */
export class UnauthenticatedError extends CustomApi {
  constructor(message: string) {
    super(message);
    this.statusCode = StatusCodes.UNAUTHORIZED;
  }
}
