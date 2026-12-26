import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { CocktailLifecycleService } from './cocktails/cocktail-lifecycle.service';

async function main(): Promise<void> {
  if (
    process.argv.length !== 3 ||
    process.argv[2] !== '--apply' ||
    process.env.BARBOOK_RECIPE_PURGE_ENABLED !== '1'
  ) {
    throw new Error(
      'Recipe purge is disabled. Pass --apply and enable the maintenance environment.',
    );
  }
  const context = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error'],
  });
  try {
    const count = await context.get(CocktailLifecycleService).purgeExpired();
    process.stdout.write(`Cocktail trash: ${count} expired recipes purged.\n`);
  } finally {
    await context.close();
  }
}

void main().catch((error: unknown) => {
  const name = error instanceof Error ? error.name : 'UnknownError';
  process.stderr.write(`Cocktail trash maintenance failed (${name}).\n`);
  process.exitCode = 1;
});
