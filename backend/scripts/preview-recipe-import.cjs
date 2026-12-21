'use strict';

require('reflect-metadata');
const { closeSync, fstatSync, openSync, readSync } = require('node:fs');
const { ValidationPipe, BadRequestException } = require('@nestjs/common');
const {
  CreateCocktailDto,
} = require('../dist/cocktails/dto/create-cocktail.dto');
const { canonicalRecipeName } = require('../dist/cocktails/recipe-name-policy');
const {
  CocktailCreationValidationError,
  createCocktailSlug,
  requireCocktailCreationSlug,
  validateRecipeIngredients,
  validateGarnishes,
} = require('../dist/cocktails/cocktail-creation.rules');

const MAX_BYTES = 1024 * 1024;
const MAX_RECIPES = 100;
const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

function readBatch(path) {
  const fd = openSync(path, 'r');
  try {
    if (!fstatSync(fd).isFile())
      throw new Error('Choisis un fichier JSON ordinaire.');
    const buffer = Buffer.alloc(MAX_BYTES + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const n = readSync(fd, buffer, offset, buffer.length - offset, null);
      if (n === 0) break;
      offset += n;
    }
    if (offset > MAX_BYTES)
      throw new Error('Fichier trop volumineux (maximum : 1 Mio).');
    const value = JSON.parse(
      new TextDecoder('utf-8', { fatal: true }).decode(
        buffer.subarray(0, offset),
      ),
    );
    if (
      !Array.isArray(value) ||
      value.length < 1 ||
      value.length > MAX_RECIPES
    ) {
      throw new Error(
        'Le fichier doit contenir un tableau de 1 à 100 recettes.',
      );
    }
    return value;
  } finally {
    closeSync(fd);
  }
}

async function preview(batch) {
  const rows = [];
  for (const [index, raw] of batch.entries()) {
    const row = { line: index + 1, name: null, errors: [] };
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      row.errors.push('La recette doit être un objet.');
    } else {
      row.name =
        typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : null;
      try {
        const dto = await pipe.transform(raw, {
          type: 'body',
          metatype: CreateCocktailDto,
        });
        row.canonicalName = canonicalRecipeName(dto.name);
        row.slug = createCocktailSlug(dto.name);
        const ingredients = validateRecipeIngredients(dto.ingredients);
        validateGarnishes(dto.garnishes ?? []);
        if (
          dto.mainAlcoholName != null &&
          !ingredients.has(
            requireCocktailCreationSlug(
              dto.mainAlcoholName,
              'Main alcohol name',
            ),
          )
        ) {
          row.errors.push(
            'L’alcool principal doit figurer dans les ingrédients.',
          );
        }
      } catch (error) {
        if (error instanceof BadRequestException) {
          const { message } = error.getResponse();
          row.errors.push(
            ...(Array.isArray(message) ? message : ['Recette invalide.']),
          );
        } else if (error instanceof CocktailCreationValidationError) {
          row.errors.push(error.message);
        } else {
          throw error;
        }
      }
    }
    rows.push(row);
  }

  for (const field of ['canonicalName', 'slug']) {
    const groups = new Map();
    for (const row of rows) {
      if (!row[field]) continue;
      const group = groups.get(row[field]) ?? [];
      group.push(row);
      groups.set(row[field], group);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      if (
        field === 'slug' &&
        new Set(group.map((row) => row.canonicalName)).size === 1
      )
        continue;
      for (const row of group) {
        const otherRows = group
          .filter((other) => other !== row)
          .map((other) => other.line);
        row.errors.push(
          (field === 'slug' ? 'URL identique' : 'Nom canonique identique') +
            ' dans le fichier : recette(s) ' +
            otherRows.join(', ') +
            '.',
        );
      }
    }
  }

  return {
    valid: rows.filter((row) => row.errors.length === 0).length,
    total: rows.length,
    rows,
  };
}

async function main() {
  const [path] = process.argv.slice(2);
  if (!path || process.argv.length !== 3)
    throw new Error(
      'Usage : node scripts/preview-recipe-import.cjs recettes.json',
    );
  const result = await preview(readBatch(path));
  console.log(JSON.stringify(result, null, 2));
  if (result.valid !== result.total) process.exitCode = 1;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(
      error instanceof SyntaxError
        ? 'Le fichier ne contient pas de JSON valide.'
        : error.message,
    );
    process.exitCode = 1;
  });
}

module.exports = { preview };
