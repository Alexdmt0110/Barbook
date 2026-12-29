import { NestExpressApplication } from '@nestjs/platform-express';
import * as request from 'supertest';
import { CocktailContentService } from '../src/cocktails/cocktail-content.service';
import { PrismaService } from '../src/database/prisma.service';
import {
  Actor,
  browserHeaders,
  createActor,
  createApplicationFixture,
  recipePayload,
} from './helpers/application-fixture';

const jpeg =
  '/9j/4AAQSkZJRgABAgAAAQABAAD//gAQTGF2YzYxLjE5LjEwMQD/2wBDAAgEBAQEBAUFBQUFBQYGBgYGBgYGBgYGBgYHBwcICAgHBwcGBgcHCAgICAkJCQgICAgJCQoKCgwMCwsODg4RERT/xABMAAEBAAAAAAAAAAAAAAAAAAAABgEBAQAAAAAAAAAAAAAAAAAABgcQAQAAAAAAAAAAAAAAAAAAAAARAQAAAAAAAAAAAAAAAAAAAAD/wAARCAAQABADASIAAhEAAxEA/9oADAMBAAIRAxEAPwCtAR06f//Z';
describe('Private recipe photos over PostgreSQL/HTTP', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let actor: Actor;
  let other: Actor;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await createApplicationFixture([], 2);
    prisma = app.get(PrismaService);
    actor = await createActor(app);
    other = await createActor(app);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('creates, reads and removes a photo without exposing it across accounts or inline in the listing', async () => {
    const created = (
      await api()
        .post('/api/cocktails')
        .set(browserHeaders(actor))
        .send({ ...recipePayload(), photoJpeg: jpeg })
        .expect(201)
    ).body as { id: string; slug: string };
    const path = `/api/cocktails/id/${created.id}`;
    const image = await api()
      .get(`${path}/photo`)
      .set(browserHeaders(actor))
      .expect(200);
    expect(image.headers['content-type']).toBe('image/jpeg');
    expect(image.headers['cache-control']).toBe('no-store');
    expect(image.headers['x-content-type-options']).toBe('nosniff');
    expect(image.body).toEqual(Buffer.from(jpeg, 'base64'));
    await api().get(`${path}/photo`).set(browserHeaders(other)).expect(404);
    await api().get(`${path}/photo`).expect(401);
    const detail = await api()
      .get(`/api/cocktails/${created.slug}`)
      .set(browserHeaders(actor))
      .expect(200);
    expect(detail.body).toMatchObject({ imageUrl: `${path}/photo` });
    expect(detail.text).not.toContain(jpeg);
    const content = await app
      .get(CocktailContentService)
      .get(actor.user.id, created.id);
    await api()
      .put(`${path}/content`)
      .set(browserHeaders(actor))
      .send({
        ...content.content,
        photoJpeg: null,
        expectedContentVersion: content.contentVersion,
      })
      .expect(200);
    await api().get(`${path}/photo`).set(browserHeaders(actor)).expect(404);
    expect(
      await prisma.cocktailPhoto.count({ where: { cocktailId: created.id } }),
    ).toBe(0);
    const stale = await api()
      .put(`${path}/content`)
      .set(browserHeaders(actor))
      .send({
        ...content.content,
        photoJpeg: jpeg,
        expectedContentVersion: content.contentVersion,
      });
    expect(stale.status).toBe(409);
  });

  it('rejects invalid photo bytes without writing any recipe', async () => {
    const payload = recipePayload();
    await api()
      .post('/api/cocktails')
      .set(browserHeaders(actor))
      .send({
        ...payload,
        photoJpeg: Buffer.from('<svg></svg>').toString('base64'),
      })
      .expect(400);
    expect(await prisma.cocktail.count({ where: { name: payload.name } })).toBe(
      0,
    );
  });
});
