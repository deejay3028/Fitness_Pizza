// Defines API errors that carry an HTTP status and a corresponding error name.
const names = {
  400: 'BadRequest',
  404: 'NotFound',
  405: 'MethodNotAllowed',
  409: 'Conflict',
  413: 'PayloadTooLarge',
  415: 'UnsupportedMediaType',
  500: 'GeneralError'
}

export class ApiError extends Error {
  constructor(readonly code: keyof typeof names, message: string) {
    super(message)
    this.name = names[code]
  }
}
