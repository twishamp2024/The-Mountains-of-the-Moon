type Handler<T> = (v: T) => void;
/** Minimal typed event bus. */
export class Events<M> {
  private map = new Map<keyof M, Set<Handler<any>>>();
  on<K extends keyof M>(k: K, f: Handler<M[K]>): () => void {
    if (!this.map.has(k)) this.map.set(k, new Set());
    this.map.get(k)!.add(f);
    return () => this.map.get(k)?.delete(f);
  }
  emit<K extends keyof M>(k: K, v: M[K]) { this.map.get(k)?.forEach((f) => f(v)); }
}
