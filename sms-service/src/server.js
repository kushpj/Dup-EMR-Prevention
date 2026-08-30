require('dotenv').config({ quiet: true });
const { createApp } = require('./app');

const PORT = process.env.PORT || 3000;
const { app } = createApp();

app.listen(PORT, () => {
  console.log(`Dup-EMR SMS service listening on port ${PORT}`);
});
