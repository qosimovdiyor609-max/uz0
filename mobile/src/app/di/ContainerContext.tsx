import { createContext, useContext, useState, type ReactNode } from 'react';
import { createContainer, type Container } from './createContainer';

const ContainerContext = createContext<Container | null>(null);

export function ContainerProvider({ children }: { children: ReactNode }) {
  const [container] = useState(createContainer);
  return <ContainerContext.Provider value={container}>{children}</ContainerContext.Provider>;
}

export function useContainer(): Container {
  const container = useContext(ContainerContext);
  if (!container) throw new Error('useContainer must be used inside ContainerProvider');
  return container;
}
