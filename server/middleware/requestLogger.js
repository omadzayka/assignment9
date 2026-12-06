//Logs one line per request when the response has been sent:
// POST/api/auth/login 401 287.4 ms
// Only method, URL, status and duration
// the Authorization header holds the token
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)} ms`);
  });
  next();
}

