// components
import { PageContainer, StartHere, TeleportButton } from "@/components";

// hooks
import { useGameState } from "@/hooks/useGameState";

/**
 * Teleport hub: jump to your booth ("display" to players), claiming one first if needed, or back to the Main Scene
 */
export const Teleport = () => {
  const { isLoading } = useGameState();

  return (
    <PageContainer isLoading={isLoading} headerText="Find your display">
      <div className="grid gap-4">
        <StartHere />
        <TeleportButton destination="main-scene" className="btn btn-outline">
          Back to the workshop
        </TeleportButton>
      </div>
    </PageContainer>
  );
};

export default Teleport;
