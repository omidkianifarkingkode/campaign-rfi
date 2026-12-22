import { validate } from './project.mjs';

try {
  const { stats } = await validate();
  console.log(JSON.stringify(stats));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
