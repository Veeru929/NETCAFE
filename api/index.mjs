import { handleApi } from '../server/routes.mjs';

export default async function handler(req, res) {
  return handleApi(req, res);
}
