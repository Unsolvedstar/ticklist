// An error whose message is meant for the person using the app. `fields` maps a form field to what is wrong with it.
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

export const notFound = (what) => new HttpError(404, `That ${what} doesn't exist, or it isn't yours.`);
