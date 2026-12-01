export const createRbacStorage = <
  TStorage extends abstract new (...args: any[]) => any,
>(
  storage: TStorage,
  ...args: ConstructorParameters<TStorage>
): InstanceType<TStorage> => {
  const Ctor = storage as unknown as new (
    ...args: ConstructorParameters<TStorage>
  ) => InstanceType<TStorage>;
  return new Ctor(...args);
};
