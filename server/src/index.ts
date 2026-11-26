import { createApp } from "./app";
import { checkDatabaseConnection } from "./db";
import { env } from "./env";

await checkDatabaseConnection();
console.log("Connected to database");

const app = createApp();

app.listen(env.PORT, () => {
  console.log(`Server listening on http://localhost:${env.PORT}`);
});
