const { openDatabase, closeDatabase } = require('./db');

openDatabase()
  .then(() => {
    closeDatabase();
    console.log('Database migrations applied.');
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
