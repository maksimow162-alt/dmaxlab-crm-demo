
import { useEffect, useState, type FormEvent } from 'react';
import './App.css';

type Lead = {
  id: number;
  name: string;
  contact: string;
  service: string;
  status: string;
  date: string;
};

const STORAGE_KEY = 'dmaxlab-crm-leads';

const DEMO_MODE = import.meta.env.PROD;

function getDemoLeads(): Lead[] {
  const saved = localStorage.getItem(STORAGE_KEY);

  if (saved !== null) {
    try {
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed as Lead[];
    } catch {
      console.warn('Не удалось прочитать демоданные');
    }
  }

  const initial: Lead[] = [
    {
      id: 1,
      name: 'Мария Орлова',
      contact: 'maria@example.test',
      service: 'Разработка сайта',
      status: 'Новая',
      date: new Date().toLocaleDateString('ru-RU'),
    },
    {
      id: 2,
      name: 'Артём Волков',
      contact: '@artem_demo',
      service: 'CRM и автоматизация',
      status: 'В работе',
      date: new Date().toLocaleDateString('ru-RU'),
    },
    {
      id: 3,
      name: 'Илья Смирнов',
      contact: 'ilya@example.test',
      service: 'Telegram-бот',
      status: 'Завершена',
      date: new Date().toLocaleDateString('ru-RU'),
    },
  ];

  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function App() {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  // Загружаем заявки
useEffect(() => {
  if (DEMO_MODE) {
    setLeads(getDemoLeads());
    setLoading(false);
    setMessage('Демонстрационный режим');
    return;
  }

  let cancelled = false;

  async function loadLeads() {
    try {
      const response = await fetch('/api/leads');

      if (!response.ok) {
        throw new Error('Не удалось получить заявки');
      }

      let serverLeads: Lead[] = await response.json();

      if (serverLeads.length === 0) {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (saved) {
          const oldLeads: unknown = JSON.parse(saved);

          if (Array.isArray(oldLeads) && oldLeads.length > 0) {
            const imported = await fetch('/api/leads/import', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ leads: oldLeads }),
            });

            if (!imported.ok) {
              throw new Error('Не удалось перенести старые заявки');
            }

            serverLeads = oldLeads as Lead[];
            localStorage.removeItem(STORAGE_KEY);
          }
        }
      }

      if (!cancelled) setLeads(serverLeads);
    } catch (error) {
      console.error(error);
      if (!cancelled) {
        setMessage('Ошибка соединения с сервером. Проверь backend.');
      }
    } finally {
      if (!cancelled) setLoading(false);
    }
  }

  loadLeads();

  return () => {
    cancelled = true;
  };
}, []);

  const filteredLeads = leads.filter((lead) =>
    `${lead.name} ${lead.contact} ${lead.service}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  // Изменение статуса на сервере
  async function changeStatus(id: number, status: string) {
    if (DEMO_MODE) {
  setLeads((current) => {
    const updated = current.map((lead) =>
      lead.id === id ? { ...lead, status } : lead
    );

    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  });

  setMessage('Статус изменён');
  return;
}
    try {
      const response = await fetch(`/api/leads/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status }),
      });

      if (!response.ok) {
        throw new Error('Не удалось изменить статус');
      }

      const result = await response.json();

      setLeads((current) =>
        current.map((lead) =>
          lead.id === id ? result.lead : lead
        )
      );

      setMessage('Статус сохранён');
    } catch (error) {
      console.error(error);
      setMessage('Ошибка сохранения статуса');
    }
  }

  // Удаление заявки на сервере
  async function deleteLead(id: number) {
    const confirmed = window.confirm(
      'Вы действительно хотите удалить эту заявку?'
    );

    if (!confirmed) return;
    if (DEMO_MODE) {
  setLeads((current) => {
    const updated = current.filter((lead) => lead.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    return updated;
  });

  setMessage('Заявка удалена');
  return;
}

    try {
      const response = await fetch(`/api/leads/${id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Не удалось удалить заявку');
      }

      setLeads((current) =>
        current.filter((lead) => lead.id !== id)
      );

      setMessage('Заявка удалена');
    } catch (error) {
      console.error(error);
      setMessage('Ошибка удаления заявки');
    }
  }

  function openNewForm() {
    setEditingLead(null);
    setShowForm(true);
  }

  function openEditForm(lead: Lead) {
    setEditingLead(lead);
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingLead(null);
  }

  // Создание или редактирование заявки
  async function saveLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);

    const body = {
      name: String(data.get('name')),
      contact: String(data.get('contact')),
      service: String(data.get('service')),
    };
    if (DEMO_MODE) {
  if (editingLead) {
    const updatedLead = { ...editingLead, ...body };

    setLeads((current) => {
      const updated = current.map((lead) =>
        lead.id === editingLead.id ? updatedLead : lead
      );
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });

    setMessage('Изменения сохранены в демоверсии');
  } else {
    const newLead: Lead = {
      ...body,
      id: Date.now(),
      status: 'Новая',
      date: new Date().toLocaleDateString('ru-RU'),
    };

    setLeads((current) => {
      const updated = [newLead, ...current];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      return updated;
    });

    setMessage('Демо-заявка добавлена');
  }

  closeForm();
  return;
}

    try {
      const response = await fetch(
        editingLead
          ? `/api/leads/${editingLead.id}`
          : '/api/leads',
        {
          method: editingLead ? 'PATCH' : 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(body),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Ошибка сохранения');
      }

      if (editingLead) {
        setLeads((current) =>
          current.map((lead) =>
            lead.id === editingLead.id ? result.lead : lead
          )
        );

        setMessage('Изменения сохранены на сервере');
      } else {
        setLeads((current) => [result.lead, ...current]);

        setMessage(
      result.emailSent
      ? 'Заявка сохранена. Уведомление отправлено на Email.'
      : 'Заявка сохранена, но отправка Email не подтверждена.'
        );    
      }

      closeForm();
    } catch (error) {
      console.error(error);
      setMessage(
        error instanceof Error ? error.message : 'Ошибка сохранения заявки'
      );
    }
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <h2>Dmax<span>Lab</span></h2>

        <p className="menu-title">МЕНЮ</p>
        <div className="menu-item active">▦ Обзор</div>
        <div className="menu-item">♧ Заявки</div>
        <div className="menu-item">⚙ Настройки</div>

        <div className="sidebar-bottom">
          CRM Demo · DmaxLab
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h1>Обзор</h1>
            <p>Управление заявками и клиентами</p>
          </div>

          <div className="profile">D</div>
        </header>

        <section className="stats">
          <div className="stat-card">
            <p>Всего заявок</p>
            <h2>{leads.length}</h2>
          </div>

          <div className="stat-card">
            <p>Новые</p>
            <h2>{leads.filter((l) => l.status === 'Новая').length}</h2>
          </div>

          <div className="stat-card">
            <p>В работе</p>
            <h2>{leads.filter((l) => l.status === 'В работе').length}</h2>
          </div>

          <div className="stat-card">
            <p>Завершено</p>
            <h2>{leads.filter((l) => l.status === 'Завершена').length}</h2>
          </div>
        </section>

        <section className="leads">
          <div className="leads-header">
            <div>
              <h2>Последние заявки</h2>
              <p>Список обращений от клиентов</p>
            </div>

            <div className="leads-actions">
              <input
                placeholder="Поиск заявок..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />

              <button
                className="add-button"
                onClick={openNewForm}
                disabled={loading}
              >
                + Новая заявка
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Клиент</th>
                  <th>Услуга</th>
                  <th>Дата</th>
                  <th>Статус</th>
                  <th>Действия</th>
                </tr>
              </thead>

              <tbody>
                {filteredLeads.map((lead) => (
                  <tr key={lead.id}>
                    <td>
                      <strong>{lead.name}</strong>
                      <small>{lead.contact}</small>
                    </td>

                    <td>{lead.service}</td>
                    <td>{lead.date}</td>

                    <td>
                      <select
                        value={lead.status}
                        onChange={(e) =>
                          changeStatus(lead.id, e.target.value)
                        }
                      >
                        <option>Новая</option>
                        <option>В работе</option>
                        <option>Завершена</option>
                      </select>
                    </td>

                    <td>
                      <div className="row-actions">
                        <button
                          className="edit-button"
                          onClick={() => openEditForm(lead)}
                        >
                          Изменить
                        </button>

                        <button
                          className="delete-button"
                          onClick={() => deleteLead(lead.id)}
                        >
                          Удалить
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {loading && (
              <p className="empty">Загружаем заявки с сервера...</p>
            )}

            {!loading && filteredLeads.length === 0 && (
              <p className="empty">Заявки не найдены</p>
            )}
          </div>
        </section>

        {message && (
          <p className="empty" role="status">{message}</p>
        )}

        {showForm && (
          <div className="modal-overlay">
            <form className="lead-form" onSubmit={saveLead}>
              <h2>
                {editingLead ? 'Редактировать заявку' : 'Новая заявка'}
              </h2>

              <label>Имя клиента</label>
              <input
                name="name"
                defaultValue={editingLead?.name ?? ''}
                placeholder="Например, Иван Иванов"
                required
              />

              <label>Контакт</label>
              <input
                name="contact"
                defaultValue={editingLead?.contact ?? ''}
                placeholder="Телефон, email или Telegram"
                required
              />

              <label>Услуга</label>
              <select
                name="service"
                required
                defaultValue={editingLead?.service ?? ''}
              >
                <option value="" disabled>Выберите услугу</option>
                <option>Разработка сайта</option>
                <option>CRM и автоматизация</option>
                <option>Telegram-бот</option>
                <option>AI-решение</option>
                <option>Другое</option>
              </select>

              <div className="form-buttons">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={closeForm}
                >
                  Отмена
                </button>

                <button type="submit" className="add-button">
                  Сохранить
                </button>
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
