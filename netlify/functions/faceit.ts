import { api } from "../../server/api";
export default (request: Request) => api(request, process.env.FACEIT_API_KEY);
export const config = {
  path: "/api/faceit",
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
