import app from './app';

const PORT = parseInt(process.env.PORT ?? '8080', 10);
app.listen(PORT, () => {
  console.log(`ai-works-conversation-api listening on :${PORT}`);
});
