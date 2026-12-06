import {DatabaseSync} from 'node:sqlite';
// Small D1-compatible adapter for this application's SQL subset. Single-process writer.
export function openDB(path){
 const db=new DatabaseSync(path,{enableForeignKeyConstraints:true});
 db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;');
 class Statement{
  constructor(sql,args=[]){this.sql=sql;this.args=args}
  bind(...args){return new Statement(this.sql,args)}
  execute(kind){
   const s=db.prepare(this.sql);
   if(kind==='first')return s.get(...this.args)??null;
   if(kind==='all')return {success:true,results:s.all(...this.args),meta:{}};
   const r=s.run(...this.args);return {success:true,meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}};
  }
  async first(){return this.execute('first')}
  async all(){return this.execute('all')}
  async run(){return this.execute('run')}
 }
 return {prepare:sql=>new Statement(sql),async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const results=stmts.map(s=>s.execute(/^\s*SELECT\b/i.test(s.sql)?'all':'run'));db.exec('COMMIT');return results}catch(e){db.exec('ROLLBACK');throw e}},close:()=>db.close()};
}
