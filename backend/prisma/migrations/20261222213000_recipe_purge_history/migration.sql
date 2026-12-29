BEGIN;

CREATE TABLE "CocktailRetiredSlug" (
  "workspaceId" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  CONSTRAINT "CocktailRetiredSlug_pkey" PRIMARY KEY ("workspaceId", "slug"),
  CONSTRAINT "CocktailRetiredSlug_workspaceId_fkey" FOREIGN KEY ("workspaceId")
    REFERENCES "Workspace"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE FUNCTION barbook_check_retired_cocktail_slug() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "Workspace" WHERE "id" = NEW."workspaceId" FOR NO KEY UPDATE;
  IF EXISTS (
    SELECT 1 FROM "CocktailRetiredSlug"
    WHERE "workspaceId" = NEW."workspaceId" AND "slug" = NEW."slug"
  ) THEN
    RAISE unique_violation USING
      MESSAGE = 'The cocktail URL has been retired',
      CONSTRAINT = 'Cocktail_workspaceId_slug_key',
      TABLE = 'Cocktail';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "Cocktail_refuse_retired_slug"
  BEFORE INSERT OR UPDATE OF "slug", "workspaceId" ON "Cocktail"
  FOR EACH ROW EXECUTE FUNCTION barbook_check_retired_cocktail_slug();

ALTER TABLE "BatchPlan" ADD COLUMN "linkedCocktailId" TEXT;
UPDATE "BatchPlan" SET "linkedCocktailId" = "sourceCocktailId";

ALTER TABLE "BatchPlan"
  ADD CONSTRAINT "BatchPlan_linkedCocktailId_fkey"
    FOREIGN KEY ("linkedCocktailId") REFERENCES "Cocktail"("id")
    ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "BatchPlan_link_matches_source"
    CHECK ("linkedCocktailId" IS NULL OR "linkedCocktailId" = "sourceCocktailId");

CREATE INDEX "BatchPlan_linkedCocktailId_idx" ON "BatchPlan"("linkedCocktailId");

CREATE FUNCTION barbook_link_batch_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "Cocktail"
    WHERE "id" = NEW."sourceCocktailId" AND "workspaceId" = NEW."workspaceId"
  ) THEN
    RAISE foreign_key_violation USING MESSAGE = 'Batch source unavailable in this workspace';
  END IF;
  NEW."linkedCocktailId" := NEW."sourceCocktailId";
  RETURN NEW;
END;
$$;

CREATE TRIGGER "BatchPlan_link_source"
  BEFORE INSERT OR UPDATE OF "sourceCocktailId", "workspaceId" ON "BatchPlan"
  FOR EACH ROW EXECUTE FUNCTION barbook_link_batch_source();

ALTER TABLE "BatchPlan" DROP CONSTRAINT "BatchPlan_workspaceId_sourceCocktailId_fkey";

COMMIT;
