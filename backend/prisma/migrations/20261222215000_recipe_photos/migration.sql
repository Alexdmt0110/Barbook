CREATE TABLE "CocktailPhoto" (
  "cocktailId" TEXT PRIMARY KEY,
  "jpeg" BYTEA NOT NULL,
  CONSTRAINT "CocktailPhoto_cocktailId_fkey" FOREIGN KEY ("cocktailId")
    REFERENCES "Cocktail"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CocktailPhoto_size" CHECK (octet_length("jpeg") BETWEEN 8 AND 46080)
);
