require('dotenv').config({ quiet: true });
const { createApp } = require('./app');

const PORT = process.env.PORT || 3000;
const { app } = createApp();

app.listen(PORT, () => {
  console.log(`Dup-EMR web check-in app listening on port ${PORT}`);
});
