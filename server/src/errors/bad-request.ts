import { StatusCodes } from "http-status-codes";
import CustomApi from "./custom-api";

/** 400: the request is invalid. */
export class BadRequestError extends CustomApi {
  constructor(message: string) {
    super(message);
    this.statusCode = StatusCodes.BAD_REQUEST;
  }
}
