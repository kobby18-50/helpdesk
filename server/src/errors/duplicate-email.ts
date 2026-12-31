import { StatusCodes } from "http-status-codes";
import CustomApi from "./custom-api";

export class DuplicateEmailError extends CustomApi {
  constructor() {
    super("A user with this email already exists.");
    this.statusCode = StatusCodes.CONFLICT;
  }
}
