import React, { useEffect, useState } from 'react';
import { ShipId } from '../types/game';
import {
  PLAYER_SHIP_IMAGE_PATH,
  getExtractedShipDataUrl,
  subscribePlayerShipSprite,
} from '../utils/shipSprite';

interface ShipArtworkProps {
  shipId: ShipId;
  className?: string;
}

const SHADOW_BY_SHIP: Record<ShipId, string> = {
  valkyrie: 'drop-shadow-[0_0_12px_rgba(34,211,238,0.5)]',
  spectre: 'drop-shadow-[0_0_12px_rgba(56,189,248,0.55)]',
  furia: 'drop-shadow-[0_0_12px_rgba(239,68,68,0.5)]',
  aegis: 'drop-shadow-[0_0_12px_rgba(96,165,250,0.6)]',
};

export const ShipArtwork: React.FC<ShipArtworkProps> = ({ shipId, className = 'w-28 h-20' }) => {
  const [customShipUrl, setCustomShipUrl] = useState<string | null>(() => getExtractedShipDataUrl());

  useEffect(() => {
    setCustomShipUrl(getExtractedShipDataUrl());
    return subscribePlayerShipSprite(() => {
      setCustomShipUrl(getExtractedShipDataUrl());
    });
  }, []);

  return (
    <img
      src={customShipUrl ?? PLAYER_SHIP_IMAGE_PATH}
      alt="Nave do Jogador"
      className={`${className} object-contain ${SHADOW_BY_SHIP[shipId]}`}
    />
  );
};

