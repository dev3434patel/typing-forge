import { Navigate, useParams } from 'react-router-dom';
import { gameInfo } from '../catalog';
import { GameScreen } from './GameScreen';
import './games.css';

export default function GamePage() {
  const { gameId } = useParams();
  const info = gameInfo(gameId);
  if (!info) return <Navigate to="/games" replace />;
  return <GameScreen key={info.id} info={info} />;
}
