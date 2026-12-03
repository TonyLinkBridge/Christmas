import { DatabaseSync } from 'node:sqlite';
export function connectDatabase(path) {
  const database = new DatabaseSync(path);
  database.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  return {
    database,
    prepare(sql) {
      const statement=database.prepare(sql); let values=[];
      return { bind(...args){values=args;return this;}, async first(){return statement.get(...values)||null;}, async run(){const result=statement.run(...values);return {success:true,meta:{changes:Number(result.changes)}};} };
    }
  };
}
