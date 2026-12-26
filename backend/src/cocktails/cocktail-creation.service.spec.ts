import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import {
  CocktailType,
  MeasurementUnit,
  Prisma,
  RecipeMethod,
} from '../generated/prisma/client';
import { CocktailCreationService } from './cocktail-creation.service';
import { CreateCocktailDto } from './dto/create-cocktail.dto';

type DecimalMock = {
  toString(): string;
};

type FindUniqueMock = jest.Mock<Promise<unknown>, [Record<string, unknown>]>;

type IngredientUpsertMock = jest.Mock<
  Promise<{
    id: string;
    defaultAbv: DecimalMock | null;
  }>,
  [Record<string, unknown>]
>;

type CocktailCreateMock = jest.Mock<
  Promise<{
    id: string;
    slug: string;
  }>,
  [Record<string, unknown>]
>;

type CreateManyMock = jest.Mock<
  Promise<{
    count: number;
  }>,
  [Record<string, unknown>]
>;

interface TransactionMock {
  $queryRaw: jest.Mock;
  cocktailRetiredSlug: { findUnique: jest.Mock };
  ingredient: {
    upsert: IngredientUpsertMock;
  };
  cocktail: {
    create: CocktailCreateMock;
  };
  cocktailIngredient: {
    createMany: CreateManyMock;
  };
  garnishIngredient: {
    createMany: CreateManyMock;
  };
  preparationStep: {
    createMany: CreateManyMock;
  };
}

type TransactionCallback = (transaction: TransactionMock) => Promise<unknown>;

type PrismaTransactionMock = jest.Mock<Promise<unknown>, [TransactionCallback]>;

function decimal(value: number): DecimalMock {
  return {
    toString: () => value.toString(),
  };
}

function createKnownRequestError(
  code: string,
  meta?: Record<string, unknown>,
): Prisma.PrismaClientKnownRequestError {
  const error = Object.create(
    Prisma.PrismaClientKnownRequestError.prototype,
  ) as Prisma.PrismaClientKnownRequestError;

  Object.defineProperty(error, 'code', {
    configurable: false,
    enumerable: true,
    value: code,
    writable: false,
  });

  Object.defineProperty(error, 'meta', { value: meta });

  return error;
}

function buildCreateDto(
  overrides: Partial<CreateCocktailDto> = {},
): CreateCocktailDto {
  return {
    name: 'Whiskey Sour',
    type: CocktailType.CLASSIC,
    family: 'Sour',
    method: RecipeMethod.SHAKER,
    glass: 'Old fashioned',
    ice: 'Glaçons',
    notes: 'Servir bien frais.',
    mainAlcoholName: 'Bourbon',
    ingredients: [
      {
        ingredientName: 'Bourbon',
        ingredientDefaultAbv: 40,
        amount: 50,
        unit: MeasurementUnit.ML,
      },
      {
        ingredientName: 'Jus de citron jaune',
        ingredientDefaultAbv: 0,
        amount: 25,
        unit: MeasurementUnit.ML,
      },
      {
        ingredientName: 'Sirop de sucre',
        ingredientDefaultAbv: 0,
        amount: 15,
        unit: MeasurementUnit.ML,
        notes: 'Sirop simple 1:1.',
      },
    ],
    garnishes: [
      {
        ingredientName: 'Citron jaune',
        usage: 'Exprimer un zeste au-dessus du verre.',
      },
    ],
    steps: [
      'Verser les ingrédients dans un shaker.',
      'Ajouter de la glace et shaker.',
      'Filtrer dans le verre.',
    ],
    ...overrides,
  };
}

describe('CocktailCreationService', () => {
  let workspaceFindUnique: FindUniqueMock;
  let cocktailFindUnique: FindUniqueMock;

  let ingredientUpsert: IngredientUpsertMock;
  let cocktailCreate: CocktailCreateMock;

  let cocktailIngredientCreateMany: CreateManyMock;
  let garnishIngredientCreateMany: CreateManyMock;
  let preparationStepCreateMany: CreateManyMock;

  let prismaTransaction: PrismaTransactionMock;

  let transaction: TransactionMock;

  let service: CocktailCreationService;

  beforeEach(() => {
    workspaceFindUnique = jest.fn<
      Promise<unknown>,
      [Record<string, unknown>]
    >();

    cocktailFindUnique = jest.fn<Promise<unknown>, [Record<string, unknown>]>();

    ingredientUpsert = jest.fn<
      Promise<{
        id: string;
        defaultAbv: DecimalMock | null;
      }>,
      [Record<string, unknown>]
    >();

    cocktailCreate = jest.fn<
      Promise<{
        id: string;
        slug: string;
      }>,
      [Record<string, unknown>]
    >();

    cocktailIngredientCreateMany = jest.fn<
      Promise<{
        count: number;
      }>,
      [Record<string, unknown>]
    >();

    garnishIngredientCreateMany = jest.fn<
      Promise<{
        count: number;
      }>,
      [Record<string, unknown>]
    >();

    preparationStepCreateMany = jest.fn<
      Promise<{
        count: number;
      }>,
      [Record<string, unknown>]
    >();

    transaction = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'workspace-123' }]),
      cocktailRetiredSlug: { findUnique: jest.fn().mockResolvedValue(null) },
      ingredient: {
        upsert: ingredientUpsert,
      },
      cocktail: {
        create: cocktailCreate,
      },
      cocktailIngredient: {
        createMany: cocktailIngredientCreateMany,
      },
      garnishIngredient: {
        createMany: garnishIngredientCreateMany,
      },
      preparationStep: {
        createMany: preparationStepCreateMany,
      },
    };

    prismaTransaction = jest.fn<Promise<unknown>, [TransactionCallback]>();

    prismaTransaction.mockImplementation((callback) => callback(transaction));

    const prismaService = {
      workspace: {
        findUnique: workspaceFindUnique,
      },
      cocktail: {
        findUnique: cocktailFindUnique,
      },
      $transaction: prismaTransaction,
    } as unknown as PrismaService;

    service = new CocktailCreationService(prismaService);

    workspaceFindUnique.mockResolvedValue({
      id: 'workspace-123',
    });

    cocktailFindUnique.mockResolvedValue(null);

    ingredientUpsert.mockImplementation((query) => {
      const where = query['where'] as {
        workspaceId_slug: {
          slug: string;
        };
      };

      const create = query['create'] as {
        defaultAbv?: number | null;
      };

      const defaultAbv = create.defaultAbv ?? null;

      return Promise.resolve({
        id: `ingredient-${where.workspaceId_slug.slug}`,
        defaultAbv: defaultAbv === null ? null : decimal(defaultAbv),
      });
    });

    cocktailCreate.mockResolvedValue({
      id: 'cocktail-new',
      slug: 'whiskey-sour',
    });

    cocktailIngredientCreateMany.mockResolvedValue({
      count: 3,
    });

    garnishIngredientCreateMany.mockResolvedValue({
      count: 1,
    });

    preparationStepCreateMany.mockResolvedValue({
      count: 3,
    });
  });

  it('creates a complete cocktail inside the personal workspace transaction', async () => {
    const result = await service.createPersonalCocktail(
      'user-123',
      buildCreateDto(),
    );

    expect(workspaceFindUnique).toHaveBeenCalledWith({
      where: {
        personalOwnerId: 'user-123',
      },
      select: {
        id: true,
      },
    });

    expect(prismaTransaction).toHaveBeenCalledTimes(1);

    expect(cocktailCreate).toHaveBeenCalledWith({
      data: {
        workspaceId: 'workspace-123',
        slug: 'whiskey-sour',
        name: 'Whiskey Sour',
        type: CocktailType.CLASSIC,
        family: 'Sour',
        method: RecipeMethod.SHAKER,
        glass: 'Old fashioned',
        ice: 'Glaçons',
        notes: 'Servir bien frais.',
        mainAlcoholId: 'ingredient-bourbon',
      },
      select: {
        id: true,
        slug: true,
      },
    });

    expect(cocktailIngredientCreateMany).toHaveBeenCalledWith({
      data: [
        {
          workspaceId: 'workspace-123',
          cocktailId: 'cocktail-new',
          ingredientId: 'ingredient-bourbon',
          amount: 50,
          unit: MeasurementUnit.ML,
          specification: null,
          abvOverride: null,
          notes: null,
          sortOrder: 1,
        },
        {
          workspaceId: 'workspace-123',
          cocktailId: 'cocktail-new',
          ingredientId: 'ingredient-jus-de-citron-jaune',
          amount: 25,
          unit: MeasurementUnit.ML,
          specification: null,
          abvOverride: null,
          notes: null,
          sortOrder: 2,
        },
        {
          workspaceId: 'workspace-123',
          cocktailId: 'cocktail-new',
          ingredientId: 'ingredient-sirop-de-sucre',
          amount: 15,
          unit: MeasurementUnit.ML,
          specification: null,
          abvOverride: null,
          notes: 'Sirop simple 1:1.',
          sortOrder: 3,
        },
      ],
    });

    expect(garnishIngredientCreateMany).toHaveBeenCalledWith({
      data: [
        {
          workspaceId: 'workspace-123',
          cocktailId: 'cocktail-new',
          ingredientId: 'ingredient-citron-jaune',
          amount: null,
          unit: null,
          specification: null,
          usage: 'Exprimer un zeste au-dessus du verre.',
          sortOrder: 1,
        },
      ],
    });

    expect(preparationStepCreateMany).toHaveBeenCalledWith({
      data: [
        {
          cocktailId: 'cocktail-new',
          content: 'Verser les ingrédients dans un shaker.',
          sortOrder: 1,
        },
        {
          cocktailId: 'cocktail-new',
          content: 'Ajouter de la glace et shaker.',
          sortOrder: 2,
        },
        {
          cocktailId: 'cocktail-new',
          content: 'Filtrer dans le verre.',
          sortOrder: 3,
        },
      ],
    });

    expect(result).toEqual({
      id: 'cocktail-new',
      slug: 'whiskey-sour',
    });
  });

  it('resolves canonical ingredients inside the same workspace without altering the existing catalogue', async () => {
    await service.createPersonalCocktail('user-123', buildCreateDto());

    expect(ingredientUpsert).toHaveBeenCalledWith({
      where: {
        workspaceId_slug: {
          workspaceId: 'workspace-123',
          slug: 'bourbon',
        },
      },
      update: {},
      create: {
        workspaceId: 'workspace-123',
        slug: 'bourbon',
        name: 'Bourbon',
        defaultAbv: 40,
      },
      select: {
        id: true,
        defaultAbv: true,
      },
    });
  });

  it('reuses an ingredient already resolved during the transaction', async () => {
    const dto = buildCreateDto({
      garnishes: [
        {
          ingredientName: 'Bourbon',
          usage: 'Utilisé uniquement pour vérifier la résolution.',
        },
      ],
    });

    await service.createPersonalCocktail('user-123', dto);

    const bourbonCalls = ingredientUpsert.mock.calls.filter(([query]) => {
      const where = query['where'] as {
        workspaceId_slug: {
          slug: string;
        };
      };

      return where.workspaceId_slug.slug === 'bourbon';
    });

    expect(bourbonCalls).toHaveLength(1);
  });

  it('persists a recipe ABV override when the catalogue value differs', async () => {
    ingredientUpsert.mockResolvedValue({
      id: 'ingredient-gin',
      defaultAbv: decimal(40),
    });

    const dto = buildCreateDto({
      name: 'Gin Test',
      mainAlcoholName: 'Gin',
      ingredients: [
        {
          ingredientName: 'Gin',
          ingredientDefaultAbv: 47,
          amount: 50,
          unit: MeasurementUnit.ML,
        },
      ],
      garnishes: [],
    });

    cocktailCreate.mockResolvedValue({
      id: 'cocktail-gin-test',
      slug: 'gin-test',
    });

    await service.createPersonalCocktail('user-123', dto);

    expect(cocktailIngredientCreateMany).toHaveBeenCalledWith({
      data: [
        {
          workspaceId: 'workspace-123',
          cocktailId: 'cocktail-gin-test',
          ingredientId: 'ingredient-gin',
          amount: 50,
          unit: MeasurementUnit.ML,
          specification: null,
          abvOverride: 47,
          notes: null,
          sortOrder: 1,
        },
      ],
    });
  });

  it.each([undefined, null])(
    'creates a cocktail without a main alcohol when the optional value is %s',
    async (mainAlcoholName) => {
      await service.createPersonalCocktail(
        'user-123',
        buildCreateDto({ mainAlcoholName }),
      );

      expect(cocktailCreate.mock.calls[0]?.[0]['data']).toMatchObject({
        mainAlcoholId: null,
      });
    },
  );

  it.each(['New', '  NÉW !!!  '])(
    'keeps a cocktail named %s reachable outside the creation route',
    async (name) => {
      await service.createPersonalCocktail(
        'user-123',
        buildCreateDto({ name }),
      );

      expect(cocktailFindUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            workspaceId_slug: {
              workspaceId: 'workspace-123',
              slug: 'new-cocktail',
            },
          },
        }),
      );
      expect(cocktailCreate.mock.calls[0]?.[0]['data']).toMatchObject({
        name,
        slug: 'new-cocktail',
      });
    },
  );

  it('maps an invalid cocktail name to a bad request before persistence', async () => {
    await expect(
      service.createPersonalCocktail(
        'user-123',
        buildCreateDto({
          name: '--- !!! ---',
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(cocktailFindUnique).not.toHaveBeenCalled();

    expect(prismaTransaction).not.toHaveBeenCalled();
  });

  it('rejects a main alcohol that is absent from the recipe before the transaction', async () => {
    await expect(
      service.createPersonalCocktail(
        'user-123',
        buildCreateDto({
          mainAlcoholName: 'Gin',
        }),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prismaTransaction).not.toHaveBeenCalled();
  });

  it('maps a non-alcoholic selected main ingredient to a bad request', async () => {
    const dto = buildCreateDto({
      mainAlcoholName: 'Tonic',
      ingredients: [
        {
          ingredientName: 'Tonic',
          ingredientDefaultAbv: 0,
          amount: 100,
          unit: MeasurementUnit.ML,
        },
      ],
      garnishes: [],
    });

    await expect(
      service.createPersonalCocktail('user-123', dto),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(cocktailCreate).not.toHaveBeenCalled();
  });

  it('returns conflict when the cocktail slug already exists', async () => {
    cocktailFindUnique.mockResolvedValue({
      id: 'existing-cocktail',
      name: 'Whiskey Sour',
    });

    await expect(
      service.createPersonalCocktail('user-123', buildCreateDto()),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prismaTransaction).not.toHaveBeenCalled();
  });

  it.each([
    [' WHÍSKEY --- Sour ', 'COCKTAIL_NAME_TAKEN'],
    ['Renamed recipe', 'COCKTAIL_SLUG_RESERVED'],
  ])(
    'identifies only the known conflict for existing name %s',
    async (name, code) => {
      cocktailFindUnique
        .mockResolvedValueOnce(
          code === 'COCKTAIL_NAME_TAKEN'
            ? { id: 'existing-cocktail', name }
            : null,
        )
        .mockResolvedValueOnce({ id: 'existing-cocktail', name });
      await expect(
        service.createPersonalCocktail('user-123', buildCreateDto()),
      ).rejects.toMatchObject({ response: { statusCode: 409, code } });
      expect(prismaTransaction).not.toHaveBeenCalled();
    },
  );

  it('retries a rolled-back ingredient collision using a fresh transaction', async () => {
    prismaTransaction.mockRejectedValueOnce(
      createKnownRequestError('P2002', { modelName: 'Ingredient' }),
    );

    await expect(
      service.createPersonalCocktail('user-123', buildCreateDto()),
    ).resolves.toEqual({ id: 'cocktail-new', slug: 'whiskey-sour' });

    expect(prismaTransaction).toHaveBeenCalledTimes(2);
  });

  it('bounds catalogue retries and reports temporary contention without a name conflict', async () => {
    prismaTransaction.mockRejectedValue(
      createKnownRequestError('P2002', { modelName: 'Ingredient' }),
    );

    await expect(
      service.createPersonalCocktail('user-123', buildCreateDto()),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(prismaTransaction).toHaveBeenCalledTimes(3);
  });

  it('maps a concurrent cocktail slug uniqueness violation to conflict', async () => {
    cocktailCreate.mockRejectedValue(
      createKnownRequestError('P2002', { modelName: 'Cocktail' }),
    );

    await expect(
      service.createPersonalCocktail('user-123', buildCreateDto()),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prismaTransaction).toHaveBeenCalledTimes(1);

    expect(cocktailIngredientCreateMany).not.toHaveBeenCalled();
    expect(garnishIngredientCreateMany).not.toHaveBeenCalled();
    expect(preparationStepCreateMany).not.toHaveBeenCalled();
  });

  it('identifies a committed personal slug winner after rollback without replaying the write', async () => {
    cocktailFindUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'winner', name: 'Whiskey Sour' });
    cocktailCreate.mockRejectedValue(
      createKnownRequestError('P2002', { modelName: 'Cocktail' }),
    );
    await expect(
      service.createPersonalCocktail('user-123', buildCreateDto()),
    ).rejects.toMatchObject({ response: { code: 'COCKTAIL_NAME_TAKEN' } });
    expect(prismaTransaction).toHaveBeenCalledTimes(1);
    expect(cocktailFindUnique).toHaveBeenCalledTimes(3);
  });

  it('fails when the authenticated user has no personal workspace', async () => {
    workspaceFindUnique.mockResolvedValue(null);

    await expect(
      service.createPersonalCocktail('user-123', buildCreateDto()),
    ).rejects.toBeInstanceOf(InternalServerErrorException);

    expect(cocktailFindUnique).not.toHaveBeenCalled();

    expect(prismaTransaction).not.toHaveBeenCalled();
  });

  it('stops recipe persistence when cocktail creation fails inside the transaction', async () => {
    cocktailCreate.mockRejectedValue(new Error('Database write failed.'));

    await expect(
      service.createPersonalCocktail('user-123', buildCreateDto()),
    ).rejects.toThrow('Database write failed.');

    expect(cocktailIngredientCreateMany).not.toHaveBeenCalled();

    expect(garnishIngredientCreateMany).not.toHaveBeenCalled();

    expect(preparationStepCreateMany).not.toHaveBeenCalled();
  });
});
