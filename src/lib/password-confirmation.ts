export function getPasswordConfirmationError(
  password: string,
  confirmation: string,
) {
  return confirmation !== '' && confirmation !== password
    ? 'Passwords do not match.'
    : ''
}
