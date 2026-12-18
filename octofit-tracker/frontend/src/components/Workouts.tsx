import { useEffect, useState } from 'react';
import { getJson } from '../api/client.js';

type Suggestion = { title: string; reason?: string; focus?: string };

export default function Workouts() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    getJson<{ suggestions: Suggestion[] }>('/api/workouts/suggestions/mona%40example.com')
      .then((data) => setSuggestions(data.suggestions))
      .catch(() => setError('Unable to load workout suggestions'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="card">
      <div className="card-body">
        <h2 className="h4">Workout suggestions</h2>
        {loading && <p role="status">Loading workout suggestions...</p>}
        {error && <div role="alert" className="alert alert-danger">{error}</div>}
        {!loading && !error && suggestions.length === 0 && <p>No workout suggestions found.</p>}
        {!loading && !error && suggestions.length > 0 && (
          <ul className="list-group">
            {suggestions.map((suggestion) => (
              <li className="list-group-item" key={suggestion.title}>
                <strong>{suggestion.title}</strong>
                {suggestion.reason && <span>: {suggestion.reason}</span>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
