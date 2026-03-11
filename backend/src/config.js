import 'dotenv/config';

export default {
  port: parseInt(process.env.PORT || '3002', 10),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5175',
  jwtSecret: process.env.JWT_SECRET || 'change-me-in-production',
  openaiApiKey: process.env.OPENAI_API_KEY || '',
};
