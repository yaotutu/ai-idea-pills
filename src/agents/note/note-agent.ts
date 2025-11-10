/**
 * NoteAgent - �� GitHub y��H	
 */

import { config } from '@/core/config.ts';
import { noteStorage } from './note-storage.ts';
import { analyzeGitHubRepo } from './github-analyzer.ts';

export class NoteAgent {
  name = 'NoteAgent';

  constructor() {
    console.log('[NoteAgent]  ��');
  }

  /**
   * ��s�B
   */
  async invoke(input: string, userId: string): Promise<any> {
    console.log(`[NoteAgent] =� �B: "${input}"`);

    try {
      // �K/&: GitHub URL
      const isGitHub =
        input.includes('github.com') || /^[a-zA-Z0-9-]+\/[a-zA-Z0-9-._]+$/.test(input.trim());

      if (isGitHub) {
        // GitHub y��
        const repo = await analyzeGitHubRepo(input);

        if (!repo) {
          throw new Error('��� GitHub y�');
        }

        // �X:�
        const noteContent = `GitHub: ${repo.owner}/${repo.repo}\n\n${repo.description || ''}\n\nP ${repo.stars || 0} | <t ${repo.forks || 0} | =� ${repo.language || 'Unknown'}`;

        const note = noteStorage.createNote({
          content: noteContent,
          userId,
          title: `${repo.owner}/${repo.repo}`,
          tags: ['github', repo.language?.toLowerCase()].filter(Boolean),
          metadata: {
            github_url: repo.url,
            stars: repo.stars,
            forks: repo.forks,
          },
        });

        return {
          success: true,
          type: 'github_analysis',
          repo: {
            owner: repo.owner,
            name: repo.repo,
            stars: repo.stars,
            language: repo.language,
          },
          noteId: note.id,
          message: ` GitHub y���v�X${repo.owner}/${repo.repo}`,
        };
      } else {
        // n��X
        const note = noteStorage.createNote({
          content: input,
          userId,
          tags: ['note'],
        });

        return {
          success: true,
          type: 'note_saved',
          noteId: note.id,
          message: ` ���XID: ${note.id.substring(0, 16)}...	`,
        };
      }
    } catch (error: any) {
      console.error(`[NoteAgent]  1%: ${error.message}`);

      return {
        success: false,
        error: error.message,
        message: `L 1%: ${error.message}`,
      };
    }
  }

  /**
   * "�
   */
  async searchNotes(query: string, userId: string, limit = 10): Promise<any> {
    try {
      const notes = noteStorage.searchNotes(userId, query, limit);

      return {
        success: true,
        count: notes.length,
        notes: notes.map((n) => ({
          id: n.id,
          title: n.title,
          content: n.content.substring(0, 100),
          tags: n.tags,
          created_at: n.created_at,
        })),
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message,
      };
    }
  }

  /**
   * ��
   */
  async listNotes(userId: string, limit = 20): Promise<any> {
    try {
      const notes = noteStorage.listNotes(userId, limit);

      return {
        success: true,
        count: notes.length,
        notes: notes.map((n) => ({
          id: n.id,
          title: n.title,
          content: n.content.substring(0, 100),
          tags: n.tags,
          created_at: n.created_at,
        })),
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message,
      };
    }
  }
}

export const noteAgent = new NoteAgent();
