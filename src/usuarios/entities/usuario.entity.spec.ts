import { DataSource } from 'typeorm';

describe('TypeORM entity metadata', () => {
  it('builds metadata for every entity without unsupported reflected types', async () => {
    const dataSource = new DataSource({
      type: 'postgres',
      entities: [`${__dirname}/../../**/*.entity{.ts,.js}`],
    });

    await expect(
      (dataSource as unknown as { buildMetadatas(): Promise<void> }).buildMetadatas(),
    ).resolves.toBeUndefined();
  });
});
